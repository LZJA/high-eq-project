package com.highiq.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.highiq.entity.SavedPhrase;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SavedPhraseMapper extends BaseMapper<SavedPhrase> {
}
